import makeCode from 'qrcode-generator';
import { useMemo, type ReactElement } from 'react';
import Svg, { Path } from 'react-native-svg';

export function QR({ value, size }: { value: string; size: number }): ReactElement {
  const { path, count } = useMemo(() => {
    const code = makeCode(0, 'M');
    code.addData(value);
    code.make();
    const cells = code.getModuleCount();
    let d = '';
    for (let row = 0; row < cells; row += 1) for (let column = 0; column < cells; column += 1) if (code.isDark(row, column)) d += `M${column} ${row}h1v1h-1z`;
    return { path: d, count: cells };
  }, [value]);
  return <Svg accessibilityLabel="ID code" width={size} height={size} viewBox={`0 0 ${count} ${count}`}><Path d={path} fill="#26090C" /></Svg>;
}
