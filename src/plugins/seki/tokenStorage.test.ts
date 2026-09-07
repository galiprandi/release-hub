import { describe, it, expect, beforeEach, vi } from 'vitest'
import { hasSekiToken, getSekiToken } from './tokenStorage'

describe('sekiToken utility', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  describe('hasSekiToken', () => {
    it('returns true if the token exists in plugin storage', () => {
      vi.mocked(localStorage.getItem).mockReturnValue('{"token":"t","exp":123}')
      expect(hasSekiToken()).toBe(true)
    })

    it('returns false if storage is null or invalid JSON', () => {
      vi.mocked(localStorage.getItem).mockReturnValue(null)
      expect(hasSekiToken()).toBe(false)
      vi.mocked(localStorage.getItem).mockReturnValue('invalid')
      expect(hasSekiToken()).toBe(false)
    })

    it('returns false if token is null or missing', () => {
      vi.mocked(localStorage.getItem).mockReturnValue('{}')
      expect(hasSekiToken()).toBe(false)
      vi.mocked(localStorage.getItem).mockReturnValue('{"token":null,"exp":0}')
      expect(hasSekiToken()).toBe(false)
    })
  })

  describe('getSekiToken', () => {
    it('returns the token string or null', () => {
      vi.mocked(localStorage.getItem).mockReturnValue('{"token":"abc","exp":123}')
      expect(getSekiToken()).toBe('abc')
      vi.mocked(localStorage.getItem).mockReturnValue(null)
      expect(getSekiToken()).toBeNull()
      vi.mocked(localStorage.getItem).mockReturnValue('{"token":"","exp":0}')
      expect(getSekiToken()).toBeNull()
      vi.mocked(localStorage.getItem).mockImplementation(() => { throw new Error() })
      expect(getSekiToken()).toBeNull()
    })
  })
})
