# Available Image Generation Models

Based on the available Gemini models, here are the image generation options:

## Gemini Image Generation Models (Nano Banana)

These models use the `generateContent` API endpoint and support both text-to-image and image-to-image generation:

### Stable Models
- **`models/gemini-2.5-flash-image`** (Nano Banana) ⭐ **RECOMMENDED**
  - Display Name: Nano Banana
  - Description: Gemini 2.5 Flash Preview Image
  - Input Token Limit: 32,768
  - Output Token Limit: 32,768
  - Temperature: 1.0 (max: 1.0)
  - Status: Stable

### Preview Models
- **`models/gemini-2.5-flash-image-preview`** (Nano Banana)
  - Same as above, preview version
  
- **`models/gemini-3-pro-image-preview`** (Nano Banana Pro)
  - Display Name: Nano Banana Pro
  - Description: Gemini 3 Pro Image Preview
  - Input Token Limit: 131,072
  - Output Token Limit: 32,768
  - Temperature: 1.0 (max: 1.0)
  - Status: Preview (higher quality, larger context)

- **`models/nano-banana-pro-preview`** (Nano Banana Pro)
  - Same as above, alternative name

## Imagen Models (Google's Image Generation)

These models use a different API endpoint (`generateImages`) and are optimized for high-quality image generation:

### Stable Models
- **`models/imagen-4.0-generate-001`** (Imagen 4)
  - Display Name: Imagen 4
  - Description: Vertex served Imagen 4.0 model
  - Input Token Limit: 480
  - Output Token Limit: 8,192
  - Status: Stable, high quality

- **`models/imagen-4.0-fast-generate-001`** (Imagen 4 Fast)
  - Display Name: Imagen 4 Fast
  - Description: Vertex served Imagen 4.0 Fast model
  - Input Token Limit: 480
  - Output Token Limit: 8,192
  - Status: Stable, faster generation

- **`models/imagen-4.0-ultra-generate-001`** (Imagen 4 Ultra)
  - Display Name: Imagen 4 Ultra
  - Description: Vertex served Imagen 4.0 ultra model
  - Input Token Limit: 480
  - Output Token Limit: 8,192
  - Status: Stable, highest quality

### Preview Models
- **`models/imagen-4.0-generate-preview-06-06`** (Imagen 4 Preview)
- **`models/imagen-4.0-ultra-generate-preview-06-06`** (Imagen 4 Ultra Preview)

## Current Configuration

The code is currently configured to use:
- **Default Model**: `models/gemini-2.5-flash-image` (Nano Banana)
- **Environment Variable**: `GEMINI_IMAGE_MODEL` (can override default)

## Usage

To use a different model, set the environment variable:
```bash
GEMINI_IMAGE_MODEL=models/gemini-3-pro-image-preview
```

Or for Imagen models (requires different API endpoint):
```bash
GEMINI_IMAGE_MODEL=models/imagen-4.0-generate-001
```

**Note**: Imagen models may require a different API endpoint structure. The current implementation uses the `generateContent` endpoint which works with Gemini image models. If you want to use Imagen models, you may need to update the API endpoint URL.

## Recommendations

1. **For general use**: `models/gemini-2.5-flash-image` (current default)
2. **For higher quality**: `models/gemini-3-pro-image-preview` (Nano Banana Pro)
3. **For production**: Consider Imagen models if you need the highest quality (may require API changes)

