import sharp from "sharp";

/**
 * Compress and resize an image to reduce file size
 * @param {Buffer} imageBuffer - Image buffer to compress
 * @param {Object} options - Compression options
 * @param {number} [options.maxWidth=1920] - Maximum width in pixels
 * @param {number} [options.maxHeight=1920] - Maximum height in pixels
 * @param {number} [options.quality=85] - JPEG quality (1-100)
 * @param {string} [options.format='jpeg'] - Output format ('jpeg' or 'png')
 * @returns {Promise<{buffer: Buffer, mimeType: string}>} Compressed image buffer and MIME type
 */
export async function compressImage(imageBuffer, options = {}) {
  const {
    maxWidth = 1920,
    maxHeight = 1920,
    quality = 85,
    format = 'jpeg'
  } = options;

  try {
    let sharpInstance = sharp(imageBuffer);

    // Get image metadata
    const metadata = await sharpInstance.metadata();
    const { width, height } = metadata;

    // Resize if image is larger than max dimensions
    if (width > maxWidth || height > maxHeight) {
      sharpInstance = sharpInstance.resize(maxWidth, maxHeight, {
        fit: 'inside',
        withoutEnlargement: true
      });
    }

    // Compress based on format
    let outputBuffer;
    let outputMimeType;

    if (format === 'jpeg' || format === 'jpg') {
      outputBuffer = await sharpInstance
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
      outputMimeType = 'image/jpeg';
    } else {
      // For PNG, use compression level
      outputBuffer = await sharpInstance
        .png({ compressionLevel: 9, quality: quality })
        .toBuffer();
      outputMimeType = 'image/png';
    }

    // Log compression stats
    const originalSize = imageBuffer.length;
    let compressedSize = outputBuffer.length;
    let finalBuffer = outputBuffer;
    
    // If still too large (>2MB), apply more aggressive compression
    const maxFileSize = 2 * 1024 * 1024; // 2MB
    if (compressedSize > maxFileSize && format === 'jpeg') {
      console.log(`[Image Compression] File still large (${(compressedSize / 1024).toFixed(2)}KB), applying aggressive compression...`);
      
      // Recompress with lower quality and smaller dimensions
      const aggressiveQuality = Math.max(60, quality - 15);
      const aggressiveWidth = Math.floor(maxWidth * 0.8);
      const aggressiveHeight = Math.floor(maxHeight * 0.8);
      
      finalBuffer = await sharp(imageBuffer)
        .resize(aggressiveWidth, aggressiveHeight, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: aggressiveQuality, mozjpeg: true })
        .toBuffer();
      
      compressedSize = finalBuffer.length;
      console.log(`[Image Compression] Aggressive: ${(compressedSize / 1024).toFixed(2)}KB (quality: ${aggressiveQuality}, size: ${aggressiveWidth}x${aggressiveHeight})`);
    }
    
    const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
    console.log(`[Image Compression] ${(originalSize / 1024).toFixed(2)}KB → ${(compressedSize / 1024).toFixed(2)}KB (${compressionRatio}% reduction)`);

    return {
      buffer: finalBuffer,
      mimeType: outputMimeType
    };
  } catch (error) {
    console.error("Image compression error:", error);
    // Return original if compression fails
    return {
      buffer: imageBuffer,
      mimeType: format === 'jpeg' ? 'image/jpeg' : 'image/png'
    };
  }
}

/**
 * Compress a base64 encoded image
 * @param {string} base64Image - Base64 encoded image string
 * @param {Object} options - Compression options (same as compressImage)
 * @returns {Promise<{imageBase64: string, mimeType: string}>} Compressed base64 image and MIME type
 */
export async function compressBase64Image(base64Image, options = {}) {
  const imageBuffer = Buffer.from(base64Image, 'base64');
  const { buffer, mimeType } = await compressImage(imageBuffer, options);
  return {
    imageBase64: buffer.toString('base64'),
    mimeType
  };
}

