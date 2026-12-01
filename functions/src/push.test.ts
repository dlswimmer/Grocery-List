import { describe, expect, it } from 'vitest'
import { firstName, headingOutMessage } from './push.js'

describe('heading-out notification', () => {
  it('names the store', () =>
    expect(headingOutMessage('David', 'Costco', 'Groceries')).toEqual({
      title: 'David is heading to Costco',
      body: 'Add anything you need to Groceries now.',
    }))
  it('works without a store', () => expect(headingOutMessage('David', '', 'Groceries').title).toBe('David is heading to the store'))
  it('uses a first name', () => {
    expect(firstName('David Smith', 'd@example.com')).toBe('David')
    expect(firstName(undefined, 'sarah@example.com')).toBe('sarah')
  })
})
