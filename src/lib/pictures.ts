import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { toast } from './toast';

/** Takes or chooses a photo, and shrinks it so it uploads quickly on a slow connection. Null when cancelled. */
export async function getPicture(from: 'camera' | 'library'): Promise<string | null> {
  try {
    if (from === 'camera' && Platform.OS !== 'web') {
      const { granted, canAskAgain } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) {
        toast(canAskAgain ? 'The camera is needed to take a photo.' : 'Turn the camera on for RedCard in your phone settings.', 'error');
        return null;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const photo = result.canceled ? undefined : result.assets[0];
    if (!photo) return null;
    const work = ImageManipulator.manipulate(photo.uri);
    if (Math.max(photo.width, photo.height) > 1600) work.resize(photo.width >= photo.height ? { width: 1600 } : { height: 1600 });
    const saved = await (await work.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    return `data:image/jpeg;base64,${saved.base64}`;
  } catch {
    toast('This photo could not be opened. Try another one.', 'error');
    return null;
  }
}
