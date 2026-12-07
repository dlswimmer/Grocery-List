import { describe, expect, it } from 'vitest'
import { fetchRecipe, isPrivateAddress, parseRecipePage, RecipeError } from './recipe.js'

const ld = (data: unknown) =>
  `<html><head><title>x</title><script type="application/ld+json">${JSON.stringify(data)}</script></head></html>`

describe('parseRecipePage', () => {
  it('reads a plain JSON-LD recipe', () => {
    const html = ld({
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: 'Easy Chicken Tacos',
      recipeYield: ['4', '4 servings'],
      recipeIngredient: ['1 lb chicken breasts', '8 small tortillas', '1 cup shredded cheddar &amp; jack'],
    })
    expect(parseRecipePage(html)).toEqual({
      name: 'Easy Chicken Tacos',
      servings: '4',
      ingredients: ['1 lb chicken breasts', '8 small tortillas', '1 cup shredded cheddar & jack'],
    })
  })

  it('finds the recipe inside a Yoast-style @graph', () => {
    const html = ld({
      '@graph': [
        { '@type': 'WebPage', name: 'Page' },
        { '@type': ['Recipe', 'NewsArticle'], name: 'Chili', recipeIngredient: ['2 cans kidney beans'] },
      ],
    })
    expect(parseRecipePage(html)?.ingredients).toEqual(['2 cans kidney beans'])
  })

  it('skips broken JSON and falls back to microdata', () => {
    const html = `<title>Grandma's Pie | Food Blog</title>
      <script type="application/ld+json">{not json</script>
      <li itemprop="recipeIngredient">2 <b>cups</b> flour</li>
      <li itemprop="recipeIngredient">1 cup butter</li>`
    expect(parseRecipePage(html)).toEqual({ name: "Grandma's Pie", ingredients: ['2 cups flour', '1 cup butter'], servings: '' })
  })

  it('returns null for a page with no recipe', () => {
    expect(parseRecipePage(ld({ '@type': 'Article', name: 'News' }))).toBeNull()
  })
})

describe('isPrivateAddress', () => {
  it('blocks internal addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.4', '172.20.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1']) {
      expect(isPrivateAddress(ip), ip).toBe(true)
    }
  })
  it('allows public ones', () => {
    for (const ip of ['151.101.1.1', '8.8.8.8', '2606:4700::1111']) expect(isPrivateAddress(ip), ip).toBe(false)
  })
})

describe('fetchRecipe', () => {
  it('refuses internal hosts before fetching', async () => {
    const never = (() => {
      throw new Error('fetched')
    }) as unknown as typeof fetch
    await expect(fetchRecipe('http://169.254.169.254/computeMetadata/v1/', never)).rejects.toBeInstanceOf(RecipeError)
    await expect(fetchRecipe('http://metadata.google.internal/', never)).rejects.toBeInstanceOf(RecipeError)
    await expect(fetchRecipe('file:///etc/passwd', never)).rejects.toBeInstanceOf(RecipeError)
  })

  it('checks where a redirect goes', async () => {
    const redirecting = (async () =>
      new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/' } })) as unknown as typeof fetch
    await expect(fetchRecipe('https://93.184.215.14/recipe', redirecting)).rejects.toThrow("can't be opened")
  })

  it('reads the page it gets', async () => {
    const ok = (async () =>
      new Response(ld({ '@type': 'Recipe', name: 'Soup', recipeIngredient: ['1 onion'] }))) as unknown as typeof fetch
    expect((await fetchRecipe('https://93.184.215.14/soup', ok)).name).toBe('Soup')
  })
})
