import { AppError } from '../utils/AppError';

export class AiImageService {
  /**
   * Generates a photorealistic e-commerce studio image prompt for a product.
   */
  public generateProductImagePrompt(product: { name: string; brand: string; category: string; description?: string }): string {
    return `Create a high-quality photorealistic studio product image of a premium ${product.category} corresponding to the product catalog entry '${product.name}' by ${product.brand}. Show the product in a clean three-quarter angle on a neutral studio background. Product-focused e-commerce photography, realistic proportions, realistic materials, soft studio lighting, sharp details, no people, no promotional text, no price, no watermark.`;
  }

  /**
   * Generates a prompt for a category image.
   */
  public generateCategoryImagePrompt(categoryName: string): string {
    return `Create a high-quality photorealistic composition showing a selection of premium ${categoryName}. Clean e-commerce photography, neutral studio background, modern aesthetics, no people, no text, no watermarks.`;
  }

  /**
   * Calls the AI provider to generate an image.
   * If OPENAI_API_KEY is not configured, it returns a deterministic placeholder URL.
   */
  public async generateImage(prompt: string, fallbackText: string): Promise<string> {
    const apiKey = process.env.OPENAI_API_KEY;

    // Fallback if no AI provider is configured
    if (!apiKey) {
      console.log('OPENAI_API_KEY not found. Using deterministic fallback image for:', fallbackText);
      const text = encodeURIComponent(fallbackText.substring(0, 30));
      // Using a deterministic placeholder service
      return `https://placehold.co/800x800/1e293b/ffffff.png?text=${text}`;
    }

    try {
      console.log('Requesting image generation from OpenAI for prompt:', prompt);
      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: prompt,
          n: 1,
          size: '1024x1024',
          quality: 'standard'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('OpenAI API Error:', errorData);
        throw new AppError('Failed to generate AI image', 502);
      }

      const data = await response.json();
      if (!data.data || data.data.length === 0) {
        throw new AppError('OpenAI returned no image', 500);
      }

      return data.data[0].url;
    } catch (error: any) {
      console.error('AI Image Generation Error:', error);
      // Even if AI fails, fallback gracefully so the app doesn't break
      const text = encodeURIComponent(fallbackText.substring(0, 30));
      return `https://placehold.co/800x800/1e293b/ffffff.png?text=${text}`;
    }
  }
}
