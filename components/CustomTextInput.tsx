import React from 'react';
import { View, TextInputProps } from 'react-native';
import { Field } from '@/components/ui/kit';

interface CustomTextInputProps extends TextInputProps {
  label?: string;
}

/** Labelled input for the auth forms, built on the shared Field. */
export const CustomTextInput = ({ label, ...props }: CustomTextInputProps) => (
  <View style={{ width: '100%', marginBottom: 16 }}>
    <Field label={label} autoCapitalize="none" accessibilityLabel={label} {...props} />
  </View>
);
