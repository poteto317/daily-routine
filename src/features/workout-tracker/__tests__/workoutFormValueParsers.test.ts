import { toPositiveNumber } from "../workoutFormValueParsers";
it.each(["", " ", "0", "-1", "NaN", "Infinity"])(
  "正の有限数以外を拒否する: %s",
  (value) => {
    expect(toPositiveNumber(value)).toBeNull();
  },
);
it.each([
  [" 1.5 ", 1.5],
  ["1e2", 100],
])("数値表記の受け入れを維持する: %s", (value, expected) => {
  expect(toPositiveNumber(String(value))).toBe(expected);
});
