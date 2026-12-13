import { Alert, Platform } from 'react-native';

/** Shows a message on web and native alike. */
export const notify = (message: string, title = 'Bilgi') => {
  if (Platform.OS === 'web') window.alert(message);
  else Alert.alert(title, message);
};

/** Yes/no question that resolves to true when confirmed. */
export const confirmAsync = (title: string, message: string, confirmLabel = 'Onayla', destructive = false) =>
  new Promise<boolean>((resolve) => {
    if (Platform.OS === 'web') {
      resolve(window.confirm(`${title}\n\n${message}`));
      return;
    }
    Alert.alert(title, message, [
      { text: 'Vazgeç', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
