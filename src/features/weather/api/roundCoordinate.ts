/** 第三者 API へ送る緯度経度を小数点以下 2 桁に丸める */
export const roundCoordinate = (value: number): number =>
  Number(value.toFixed(2));
