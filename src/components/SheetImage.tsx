import { Image } from 'expo-image';
import type { ReactElement } from 'react';

import { fileUrl } from '@/lib/api';

export function SheetImage({ uri, label, fit = 'cover' }: { uri: string; label: string; fit?: 'cover' | 'contain' }): ReactElement {
  return <Image source={uri === 'sample' ? require('../../assets/images/sample-sheet.jpg') : { uri: fileUrl(uri) }} contentFit={fit} contentPosition={fit === 'cover' ? 'top' : 'center'} transition={150} accessibilityLabel={label} style={{ width: '100%', height: '100%' }} />;
}
