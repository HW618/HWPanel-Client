import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/core/theme';

import { textStyle } from './style';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testID?: string;
}

export function BottomSheet({ visible, onClose, title, children, testID }: BottomSheetProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.color['bg.overlay'] }]}
          testID={testID ? `${testID}-overlay` : undefined}
        />
        <View
          style={{
            backgroundColor: theme.color['bg.surface'],
            borderTopLeftRadius: theme.radius.xl,
            borderTopRightRadius: theme.radius.xl,
            maxHeight: '90%',
            paddingBottom: insets.bottom + theme.spacing['4'],
            paddingHorizontal: theme.spacing.pageHorizontal,
            paddingTop: theme.spacing['2'],
          }}
          testID={testID}
        >
          <View
            style={{
              alignSelf: 'center',
              backgroundColor: theme.color['border.control'],
              borderRadius: theme.radius.pill,
              height: theme.spacing['1'],
              marginBottom: theme.spacing['3'],
              width: theme.spacing['8'],
            }}
          />
          {title ? (
            <Text
              style={{
                ...textStyle(theme, 'sectionTitle'),
                color: theme.color['text.primary'],
                marginBottom: theme.spacing['3'],
              }}
            >
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}
