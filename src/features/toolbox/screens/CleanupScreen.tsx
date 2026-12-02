import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBytes } from '@/core/format';
import { useTranslation } from '@/core/i18n';
import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  FeaturePageHeader,
  Toast,
  textStyle,
  useDangerConfirm,
  type Tone,
} from '@/core/ui';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import { runCleanup, scanCleanup } from '../api/toolbox';
import type { CleanCategory, CleanData, CleanNode, CleanSubmitItem } from '../api/types';

const CATEGORIES: readonly CleanCategory[] = [
  'systemClean',
  'containerClean',
  'backupClean',
  'uploadClean',
  'downloadClean',
  'systemLogClean',
];

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function walkNodes(nodes: CleanNode[], callback: (node: CleanNode) => void): void {
  for (const node of nodes) {
    callback(node);
    walkNodes(node.children, callback);
  }
}

function toSubmission(nodes: CleanNode[], selected: ReadonlySet<string>): CleanSubmitItem[] {
  const result: CleanSubmitItem[] = [];
  walkNodes(nodes, (node) => {
    if (node.canDelete && selected.has(node.id)) {
      result.push({ name: node.name || node.label, size: node.size, treeType: node.type });
    }
  });
  return result;
}

function CleanNodes({
  depth = 0,
  nodes,
  onToggle,
  selected,
}: {
  depth?: number;
  nodes: CleanNode[];
  onToggle: (node: CleanNode) => void;
  selected: ReadonlySet<string>;
}) {
  const theme = useAppTheme();

  return nodes.map((node) => (
    <View key={node.id} style={{ paddingLeft: depth * theme.spacing['3'] }}>
      {node.canDelete ? (
        <Checkbox
          checked={selected.has(node.id)}
          label={`${node.label}${node.size > 0 ? ` · ${formatBytes(node.size)}` : ''}`}
          onChange={() => onToggle(node)}
          testID={`clean-node-${node.id}`}
        />
      ) : (
        <Text
          style={{
            ...textStyle(theme, 'bodyMedium'),
            color: theme.color['text.secondary'],
            paddingVertical: theme.spacing['2'],
          }}
        >
          {node.label}
          {node.size > 0 ? ` · ${formatBytes(node.size)}` : ''}
        </Text>
      )}
      {node.children.length > 0 ? (
        <CleanNodes
          depth={depth + 1}
          nodes={node.children}
          onToggle={onToggle}
          selected={selected}
        />
      ) : null}
    </View>
  ));
}

export function CleanupScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = paramOf(params.serverId);
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const confirm = useDangerConfirm();
  const { session, sessionQuery } = useServerSession(serverId);
  const [scan, setScan] = useState<CleanData | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [scanning, setScanning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null);
  const [error, setError] = useState<unknown>(null);

  const submitItems = useMemo(() => {
    if (scan == null) {
      return [];
    }
    return CATEGORIES.flatMap((category) => toSubmission(scan[category], selected));
  }, [scan, selected]);

  const totalSize = useMemo(() => {
    if (scan == null) {
      return 0;
    }
    let total = 0;
    for (const category of CATEGORIES) {
      walkNodes(scan[category], (node) => {
        if (node.canDelete) {
          total += node.size;
        }
      });
    }
    return total;
  }, [scan]);

  const selectedSize = submitItems.reduce((sum, item) => sum + item.size, 0);
  const loadingError = error ?? sessionQuery.error;

  const showToast = (message: string, tone: Tone) => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 2500);
  };

  const startScan = async () => {
    if (session == null) {
      return;
    }
    setScanning(true);
    setError(null);
    try {
      const next = await scanCleanup(session);
      setScan(next);
      setSelected(new Set());
    } catch (cause) {
      setError(cause);
      showToast(t('toolbox.clean.scanFailed'), 'danger');
    } finally {
      setScanning(false);
    }
  };

  const toggle = (node: CleanNode) => {
    setSelected((previous) => {
      const next = new Set(previous);
      const ids: string[] = [];
      walkNodes([node], (current) => ids.push(current.id));
      const selecting = !next.has(node.id);
      ids.forEach((id) => {
        if (selecting) {
          next.add(id);
        } else {
          next.delete(id);
        }
      });
      return next;
    });
  };

  const requestClean = () => {
    if (submitItems.length === 0) {
      return;
    }
    void confirm({
      cancelLabel: t('toolbox.clean.cancel'),
      confirmLabel: t('toolbox.clean.confirm'),
      description: t('toolbox.clean.confirmBody'),
      onConfirm: async () => {
        if (session == null) {
          throw new Error('no session');
        }
        setCleaning(true);
        try {
          await runCleanup(session, submitItems);
          showToast(t('toolbox.clean.success'), 'success');
          const next = await scanCleanup(session);
          setScan(next);
          setSelected(new Set());
        } catch (cause) {
          setError(cause);
          showToast(t('toolbox.clean.failed'), 'danger');
        } finally {
          setCleaning(false);
        }
      },
      title: t('toolbox.clean.confirmTitle'),
      tone: 'danger',
    });
  };

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + theme.spacing['6'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="cleanup-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('toolbox.entries.cleanDescription')}
        title={t('toolbox.clean.title')}
      />

      {loadingError != null ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}>
          {loadingError instanceof PanelRequestError
            ? loadingError.panelError.message
            : t('toolbox.clean.scanFailed')}
        </Text>
      ) : null}

      {scan == null ? (
        <Card>
          <EmptyState
            actionLabel={scanning ? t('toolbox.clean.scanning') : t('toolbox.clean.scan')}
            description={t('toolbox.clean.emptyBody')}
            onAction={() => void startScan()}
            testID="cleanup-empty"
            title={t('toolbox.clean.emptyTitle')}
          />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ gap: theme.spacing['2'] }}>
              <Text
                style={{ ...textStyle(theme, 'cardTitle'), color: theme.color['text.primary'] }}
              >
                {t('toolbox.clean.total', { size: formatBytes(totalSize) })}
              </Text>
              <Text
                style={{ ...textStyle(theme, 'bodyMedium'), color: theme.color['brand.primary'] }}
              >
                {t('toolbox.clean.selected', { size: formatBytes(selectedSize) })}
              </Text>
              <Button
                disabled={submitItems.length === 0 || cleaning}
                label={cleaning ? t('toolbox.clean.cleaning') : t('toolbox.clean.clean')}
                loading={cleaning}
                onPress={requestClean}
                testID="cleanup-submit"
                variant="danger"
              />
              <Button
                loading={scanning}
                onPress={() => void startScan()}
                label={t('toolbox.clean.rescan')}
                testID="cleanup-rescan"
                variant="secondary"
              />
            </View>
          </Card>

          {CATEGORIES.map((category) => {
            const nodes = scan[category];
            return (
              <Card key={category} testID={`cleanup-category-${category}`}>
                <View style={{ gap: theme.spacing['1'] }}>
                  <Text
                    style={{
                      ...textStyle(theme, 'cardTitle'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {t(`toolbox.clean.categories.${category}`)}
                  </Text>
                  {nodes.length === 0 ? (
                    <Text
                      style={{
                        ...textStyle(theme, 'caption'),
                        color: theme.color['text.muted'],
                      }}
                    >
                      {t('toolbox.clean.empty')}
                    </Text>
                  ) : (
                    <CleanNodes nodes={nodes} onToggle={toggle} selected={selected} />
                  )}
                </View>
              </Card>
            );
          })}
        </>
      )}
      {toast != null ? <Toast message={toast.message} tone={toast.tone} /> : null}
    </ScrollView>
  );
}
