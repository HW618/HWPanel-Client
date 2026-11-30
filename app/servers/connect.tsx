import { useTranslation } from '@/core/i18n';
import { TabPlaceholder } from '@/core/ui';

/** Route target for T05's connection form. */
export default function ConnectScreen() {
  const { t } = useTranslation();

  return <TabPlaceholder body={t('servers.connect.body')} title={t('servers.connect.title')} />;
}
