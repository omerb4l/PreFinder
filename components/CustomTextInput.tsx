import React, { useState } from 'react';
import { StyleSheet, View, TextInputProps } from 'react-native';
import { Text, TextInput } from '@/components/ui/AppText';
import { Colors } from '@/constants/theme';

interface CustomTextInputProps extends TextInputProps {
  label?: string;
}

export const CustomTextInput = ({ label, style, onFocus, onBlur, ...props }: CustomTextInputProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        style={[styles.input, focused && styles.inputFocused, style]}
        placeholderTextColor={Colors.gray}
        autoCapitalize="none"
        accessibilityLabel={label}
        onFocus={(e) => { setFocused(true); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        {...props}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 16,
  },
  label: {
    color: Colors.gray,
    fontSize: 14,
    marginBottom: 6,
    fontWeight: '500',
  },
  input: {
    backgroundColor: Colors.background,
    color: Colors.text,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    fontSize: 16,
  },
  inputFocused: {
    borderColor: Colors.primary,
  },
});
