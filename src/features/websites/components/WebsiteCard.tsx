import { Text, View } from 'react-native';

import { useTranslation } from '@/core/i18n';
import { sslStatus, websiteStatus } from '@/core/status';
import { useAppTheme } from '@/core/theme';
import { Card, StatusChip, textStyle } from '@/core/ui';

import type { WebsiteSummary } from '../api/types';
import { formatSslDate, websiteTypeLabel, type WebsiteTranslate } from '../labels';

export interface WebsiteCardProps {
  site: WebsiteSummary;
  onPress: () => void;
}

/** 09b WebsiteReadOnlyCard — no write affordances exist on this card. */
export function WebsiteCard({ site, onPress }: WebsiteCardProps) {
  const theme = useAppTheme();
  const { t } = useTranslation();
  const tr = t as unknown as WebsiteTranslate;

  const status = websiteStatus(site.status);
  const ssl = sslStatus(site.sslDaysLeft);
  const runtime = site.runtimeName.length > 0 ? site.runtimeName : site.appName;

  return (
    <Card onPress={onPress} testID={`website-card-${site.id}`}>
      <View style={{ gap: theme.spacing['2'] }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Text
            numberOfLines={1}
            style={{
              ...textStyle(theme, 'cardTitle'),
              color: theme.color['text.primary'],
              flex: 1,
            }}
          >
            {site.primaryDomain}
          </Text>
          <StatusChip
            label={t(`status.website.${status.labelKey}`)}
            testID={`website-status-${site.id}`}
            tone={status.tone}
          />
        </View>

        <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing['2'] }}>
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.muted'], flex: 1 }}
          >
            {t('websites.list.runtime', {
              runtime: runtime.length > 0 ? runtime : t('websites.list.unknownRuntime'),
              type: websiteTypeLabel(site.type, tr),
            })}
          </Text>
          <StatusChip
            label={
              site.sslDaysLeft == null
                ? t('status.ssl.none')
                : t(`status.ssl.${ssl.labelKey}`, { days: site.sslDaysLeft })
            }
            testID={`website-ssl-${site.id}`}
            tone={ssl.tone}
          />
        </View>

        {site.alias.length > 0 || site.remark.length > 0 ? (
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
          >
            {site.alias.length > 0 ? site.alias : site.remark}
          </Text>
        ) : null}

        {site.sslDaysLeft != null && site.sslExpireDate.length > 0 ? (
          <Text
            numberOfLines={1}
            style={{ ...textStyle(theme, 'caption'), color: theme.color['text.subtle'] }}
            testID={`website-ssl-expire-${site.id}`}
          >
            {t('websites.list.sslExpire', { date: formatSslDate(site.sslExpireDate) })}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}
