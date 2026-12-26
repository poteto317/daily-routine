/** @jest-environment node */
import { checkPhotoDimensions } from "../photoDimensions";
import { UnreadablePhotoError } from "../unreadablePhotoError";

const pngHeader = (width: number, height: number) => {
  const bytes = Buffer.from(
    "89504e470d0a1a0a0000000d494844520000000000000000080600000000000000",
    "hex",
  );
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return new File([bytes], "receipt.png");
};

it("5,000万画素・長辺の境界までは読み取る", async () => {
  await expect(
    checkPhotoDimensions(pngHeader(10000, 5000)),
  ).resolves.toBeUndefined();
  await expect(
    checkPhotoDimensions(pngHeader(500, 16384)),
  ).resolves.toBeUndefined();
});

it.each([
  pngHeader(10001, 5000),
  pngHeader(16385, 50),
  pngHeader(2, 16385),
  pngHeader(0, 100),
  new File(["broken"], "receipt.jpg", { type: "image/jpeg" }),
])("過大または寸法不明の画像を展開せずに拒否する %#", async (file) => {
  await expect(checkPhotoDimensions(file)).rejects.toBeInstanceOf(
    UnreadablePhotoError,
  );
});
