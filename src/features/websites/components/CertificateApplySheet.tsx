import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { PanelRequestError } from '@/core/errors/PanelRequestError';
import { useTranslation } from '@/core/i18n';
import { useAppTheme } from '@/core/theme';
import {
  Banner,
  BottomSheet,
  Button,
  Skeleton,
  StatusChip,
  TextField,
  textStyle,
} from '@/core/ui';

import { isValidDomain, normalizeDomain } from '../formValidation';
import { useAcmeAccounts, useCertificateApply } from '../hooks/useCertificateApply';

type DomainIssue = 'required' | 'format' | 'wildcard';

export interface CertificateApplySheetProps {
  serverId: string;
  visible: boolean;
  onClose: () => void;
  /** Called with the new certificate id once the panel accepts the request. */
  onCreated: (certificateId: number) => void;
}

/**
 * R8 / M1 §5.6 — request an HTTP-01 certificate reusing a panel ACME account.
 * Submitting only means "accepted"; the certificate detail screen then polls
 * the same certificate id. When the panel has no ACME account the form points
 * to the 1Panel Web console instead of attempting issuance.
 */
export function CertificateApplySheet({
  serverId,
  visible,
  onClose,
  onCreated,
}: CertificateApplySheetProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const accounts = useAcmeAccounts(serverId, visible);
  const apply = useCertificateApply(serverId);

  const [domain, setDomain] = useState('');
  const [issue, setIssue] = useState<DomainIssue | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setDomain('');
      setIssue(null);
      setSubmitError(null);
    }
  }, [visible]);

  const account = accounts.accounts[0] ?? null;
  const missingAccount =
    visible && !accounts.loading && accounts.error == null && account == null;

  const closeSafely = () => {
    if (!apply.submitting) {
      onClose();
    }
  };

  const submit = async () => {
    const normalized = normalizeDomain(domain);
    if (normalized.length === 0) {
      setIssue('required');
      return;
    }
    if (normalized.includes('*')) {
      setIssue('wildcard');
      return;
    }
    if (!isValidDomain(normalized)) {
      setIssue('format');
      return;
    }
    if (account == null) {
      return;
    }
    setIssue(null);
    setSubmitError(null);
    try {
      const id = await apply.submit({
        acmeAccountId: account.id,
        autoRenew: true,
        keyType: account.keyType,
        primaryDomain: normalized,
      });
      if (id != null) {
        onCreated(id);
      }
    } catch (error) {
      setSubmitError(
        error instanceof PanelRequestError
          ? error.panelError.message
          : t('websites.certs.applyFailed'),
      );
    }
  };

  const issueMessage =
    issue == null
      ? undefined
      : issue === 'required'
        ? t('websites.certs.applyDomainRequired')
        : issue === 'wildcard'
          ? t('websites.certs.applyWildcard')
          : t('websites.certs.applyDomainFormat');

  return (
    <BottomSheet
      onClose={closeSafely}
      testID="cert-apply-sheet"
      title={t('websites.certs.applyTitle')}
      visible={visible}
    >
      <View style={{ gap: theme.spacing['3'] }}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing['2'],
          }}
        >
          <StatusChip label={t('websites.certs.applyChip')} tone="brand" />
          {account != null ? (
            <Text
              numberOfLines={1}
              style={{
                ...textStyle(theme, 'caption'),
                color: theme.color['text.muted'],
                flex: 1,
              }}
            >
              {t('websites.certs.applyAccount', {
                keyType: account.keyType,
                type: account.type,
              })}
            </Text>
          ) : null}
        </View>

        {accounts.loading ? <Skeleton height={56} radius={theme.radius.md} /> : null}

        {accounts.error != null ? (
          <Banner
            message={
              accounts.error instanceof PanelRequestError
                ? accounts.error.panelError.message
                : t('websites.certs.applyAccountFailed')
            }
            tone="danger"
          />
        ) : null}

        {missingAccount ? (
          <Banner
            message={t('websites.certs.applyNoAccountBody')}
            testID="cert-apply-no-account"
            title={t('websites.certs.applyNoAccountTitle')}
            tone="warning"
          />
        ) : null}

        {account != null ? (
          <TextField
            error={issueMessage}
            hint={t('websites.certs.applyDomainHint')}
            label={t('websites.certs.applyDomainLabel')}
            onChangeText={(value) => {
              setDomain(value);
              setIssue(null);
            }}
            placeholder={t('websites.certs.applyDomainPlaceholder')}
            testID="cert-apply-domain"
            value={domain}
          />
        ) : null}

        <Banner
          message={t('websites.certs.applyWarningBody')}
          title={t('websites.certs.applyWarningTitle')}
          tone="warning"
        />

        {submitError != null ? <Banner message={submitError} tone="danger" /> : null}

        <View style={{ flexDirection: 'row', gap: theme.spacing['3'] }}>
          <View style={{ flex: 1 }}>
            <Button
              disabled={apply.submitting}
              fullWidth
              label={t('websites.certs.applyCancel')}
              onPress={closeSafely}
              testID="cert-apply-cancel"
              variant="secondary"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              disabled={
                accounts.loading ||
                account == null ||
                apply.submitting ||
                domain.trim().length === 0
              }
              fullWidth
              label={t('websites.certs.applySubmit')}
              loading={apply.submitting}
              onPress={() => {
                void submit();
              }}
              testID="cert-apply-submit"
            />
          </View>
        </View>
      </View>
    </BottomSheet>
  );
}
