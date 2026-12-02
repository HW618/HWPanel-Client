import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/core/i18n';
import { layoutConfig, useAppTheme } from '@/core/theme';
import {
  Button,
  Card,
  ErrorState,
  FeaturePageHeader,
  SelectField,
  Skeleton,
  TextField,
  textStyle,
} from '@/core/ui';
import { useActiveServerId } from '@/features/servers/hooks/useActiveServerId';
import { useServerSession } from '@/features/servers/hooks/useServerSession';

import {
  AI_CHAT_QUERY_KEY,
  ChatStreamError,
  fetchChatAccounts,
  streamChatReply,
  type ChatMessage,
} from '../api/chat';

function paramOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export function AiScreen() {
  const params = useLocalSearchParams<{ serverId?: string | string[] }>();
  const serverId = useActiveServerId(paramOf(params.serverId));
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { session, sessionQuery } = useServerSession(serverId);
  const [accountId, setAccountId] = useState('');
  const [modelId, setModelId] = useState('');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const controllerRef = useRef<AbortController | null>(null);

  const accountsQuery = useQuery({
    enabled: session != null,
    queryFn: () => fetchChatAccounts(session!),
    queryKey: AI_CHAT_QUERY_KEY(serverId),
    retry: false,
  });
  const accounts = useMemo(() => accountsQuery.data ?? [], [accountsQuery.data]);
  const account = accounts.find((item) => String(item.id) === accountId);
  const selectedModels = account?.models;
  const models = useMemo(() => selectedModels ?? [], [selectedModels]);

  useEffect(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setAccountId('');
    setModelId('');
    setInput('');
    setMessages([]);
    setChatError('');
    setSending(false);
  }, [serverId]);

  useEffect(() => {
    if (accounts.length === 0) {
      if (accountId.length > 0) {
        setAccountId('');
      }
      return;
    }
    if (!accounts.some((item) => String(item.id) === accountId)) {
      setAccountId(String(accounts[0]!.id));
    }
  }, [accountId, accounts]);

  useEffect(() => {
    if (models.length === 0) {
      if (modelId.length > 0) {
        setModelId('');
      }
      return;
    }
    if (!models.some((model) => model.id === modelId)) {
      setModelId(models[0]!.id);
    }
  }, [modelId, models]);

  const accountOptions = useMemo(
    () =>
      accounts.map((item) => ({
        label:
          item.providerName.length > 0 && item.providerName !== item.name
            ? `${item.name} · ${item.providerName}`
            : item.name,
        value: String(item.id),
      })),
    [accounts],
  );
  const modelOptions = models.map((model) => ({ label: model.name, value: model.id }));
  const error = sessionQuery.error ?? accountsQuery.error;

  const send = async () => {
    const content = input.trim();
    if (
      session == null ||
      account == null ||
      modelId.length === 0 ||
      content.length === 0 ||
      sending
    ) {
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    const userMessage: ChatMessage = { content, role: 'user' };
    const history = [...messages, userMessage];
    setMessages([...history, { content: '', role: 'assistant' }]);
    setInput('');
    setChatError('');
    setSending(true);
    try {
      await streamChatReply(session, {
        accountId: account.id,
        messages: history,
        model: modelId,
        onDelta: (delta) => {
          if (controller.signal.aborted) {
            return;
          }
          setMessages((current) => {
            const next = [...current];
            const reply = next[next.length - 1];
            if (reply?.role === 'assistant') {
              next[next.length - 1] = { ...reply, content: reply.content + delta };
            }
            return next;
          });
        },
        signal: controller.signal,
      });
      setMessages((current) => {
        const reply = current[current.length - 1];
        if (reply?.role === 'assistant' && reply.content.trim().length === 0) {
          return [...current.slice(0, -1), { ...reply, content: t('ai.chat.emptyReply') }];
        }
        return current;
      });
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setChatError(
          requestError instanceof ChatStreamError
            ? t(`ai.chat.errors.${requestError.code}`)
            : requestError instanceof Error
              ? requestError.message
              : t('ai.chat.failed'),
        );
        setMessages((current) => {
          const next = [...current];
          if (next[next.length - 1]?.role === 'assistant') {
            next.pop();
          }
          if (next[next.length - 1]?.role === 'user') {
            next.pop();
          }
          return next;
        });
        setInput(content);
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setSending(false);
      }
    }
  };

  const stop = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setSending(false);
    setMessages((current) => {
      const reply = current[current.length - 1];
      if (reply?.role !== 'assistant' || reply.content.trim().length > 0) {
        return current;
      }
      return [...current.slice(0, -1), { ...reply, content: t('ai.chat.stopped') }];
    });
  };

  return (
    <ScrollView
      contentContainerStyle={{
        gap: theme.spacing.cardGap,
        paddingBottom: insets.bottom + layoutConfig.tabBarHeight + theme.spacing['4'],
        paddingHorizontal: theme.spacing.pageHorizontal,
        paddingTop: insets.top + theme.spacing['3'],
      }}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.color['bg.canvas'], flex: 1 }}
      testID="ai-scroll"
    >
      <FeaturePageHeader
        onBack={() => router.back()}
        subtitle={t('ai.subtitle')}
        title={t('ai.chat.title')}
      />
      <Button
        label={t('ai.settings')}
        onPress={() => router.push({ pathname: '/(tabs)/ai/mcp', params: { serverId } })}
        testID="ai-open-settings"
        variant="secondary"
      />

      {error != null ? (
        <ErrorState
          actionLabel={t('logs.reload')}
          message={t('ai.loadFailed')}
          onAction={() => void accountsQuery.refetch()}
          title={t('ai.chat.loadFailed')}
        />
      ) : null}
      {accountsQuery.isPending ? <Skeleton height={160} radius={theme.radius.lg} /> : null}
      {accountsQuery.isSuccess && accounts.length === 0 ? (
        <Card>
          <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
            {t('ai.chat.noAccounts')}
          </Text>
        </Card>
      ) : null}

      {accounts.length > 0 ? (
        <Card>
          <View style={{ gap: theme.spacing['3'] }}>
            <SelectField
              label={t('ai.chat.account')}
              onChange={(value) => {
                setAccountId(value);
                setModelId('');
              }}
              options={accountOptions}
              testID="ai-chat-account"
              value={accountId}
            />
            <SelectField
              disabled={modelOptions.length === 0}
              hint={modelOptions.length === 0 ? t('ai.chat.noModels') : undefined}
              label={t('ai.chat.model')}
              onChange={setModelId}
              options={modelOptions}
              testID="ai-chat-model"
              value={modelId}
            />
          </View>
        </Card>
      ) : null}

      <Card testID="ai-chat-messages">
        <View style={{ gap: theme.spacing['3'] }}>
          {messages.length === 0 ? (
            <Text style={{ ...textStyle(theme, 'body'), color: theme.color['text.muted'] }}>
              {t('ai.chat.empty')}
            </Text>
          ) : (
            messages.map((message, index) => (
              <View
                key={`${message.role}-${index}`}
                style={{
                  alignItems: message.role === 'user' ? 'flex-end' : 'flex-start',
                  gap: theme.spacing['1'],
                }}
              >
                <Text
                  style={{
                    ...textStyle(theme, 'caption'),
                    color: theme.color['text.muted'],
                  }}
                >
                  {t(message.role === 'user' ? 'ai.chat.you' : 'ai.chat.assistant')}
                </Text>
                <View
                  style={{
                    backgroundColor:
                      message.role === 'user'
                        ? theme.color['brand.soft']
                        : theme.color['bg.surfaceSoft'],
                    borderRadius: theme.radius.md,
                    maxWidth: '92%',
                    padding: theme.spacing['3'],
                  }}
                >
                  <Text
                    selectable
                    style={{
                      ...textStyle(theme, 'body'),
                      color: theme.color['text.primary'],
                    }}
                  >
                    {message.content || t('ai.chat.thinking')}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </Card>

      {chatError.length > 0 ? (
        <Text style={{ ...textStyle(theme, 'caption'), color: theme.color['status.dangerText'] }}>
          {chatError}
        </Text>
      ) : null}
      <TextField
        label={t('ai.chat.input')}
        multiline
        numberOfLines={4}
        onChangeText={setInput}
        placeholder={t('ai.chat.placeholder')}
        testID="ai-chat-input"
        value={input}
      />
      <Button
        disabled={!sending && (!account || modelId.length === 0 || input.trim().length === 0)}
        label={t(sending ? 'ai.chat.stop' : 'ai.chat.send')}
        onPress={() => {
          if (sending) {
            stop();
          } else {
            void send();
          }
        }}
        testID="ai-chat-send"
        variant={sending ? 'secondary' : 'primary'}
      />
    </ScrollView>
  );
}
