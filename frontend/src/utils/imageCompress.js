/**
 * 将手机相机拍摄的大体积原图（常达 5MB~12MB）在浏览器端等比缩放到长边 <= 1920px 的高清 JPEG，
 * 既完整保留元器件袋上微小的 0603 / C编号字迹，又让移动网络秒传不超时。
 */
export async function compressImageFile(file, maxDimension = 1920, quality = 0.86) {
  if (!file || !file.type.startsWith('image/')) return file;
  // 小于 900KB 的截图直接原样保留，无需重编码
  if (file.size <= 900 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '');
          const compressed = new File([blob], `${baseName}.jpg`, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          resolve(compressed);
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };

    img.src = objUrl;
  });
}
