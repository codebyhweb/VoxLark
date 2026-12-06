import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MIN_TOUCH_TARGET, palette, radius, spacing, typography } from '../constants/theme';

export interface ComponentListItem {
  key: string;
  label: string;
  description: string;
  icon: string;
  onPress?: () => void;
}

export function ComponentList({ title, items }: { title?: string; items: ComponentListItem[] }) {
  return (
    <View style={styles.group}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.list}>
        {items.map((item, index) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={`${item.label}. ${item.description}`}
            onPress={item.onPress}
            disabled={!item.onPress}
            android_ripple={{ color: 'rgba(255,255,255,0.06)' }}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.divider,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.icon}>{item.icon}</Text>
            <View style={styles.body}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.description}>{item.description}</Text>
            </View>
            {item.onPress ? <Text style={styles.chevron}>›</Text> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  title: { ...typography.tiny, color: palette.textMuted, textTransform: 'uppercase', marginLeft: spacing.xs },
  list: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: MIN_TOUCH_TARGET + 8,
    gap: spacing.md,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
  pressed: { backgroundColor: palette.bgElevated },
  icon: { fontSize: 18, width: 26, textAlign: 'center' },
  body: { flex: 1, gap: 2 },
  label: { ...typography.bodyStrong, color: palette.text },
  description: { ...typography.caption, color: palette.textMuted },
  chevron: { fontSize: 22, color: palette.textMuted },
});
