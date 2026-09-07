import { describe, it, expect, vi } from 'vitest'
import { fetchPipelinesByEnvironment, apiSeki } from './api'

vi.mock('./tokenStorage', () => ({ getSekiToken: vi.fn() }))

describe('api/seki', () => {
  it('fetchPipelinesByEnvironment returns pipelines by environment', async () => {
    const mockP = { staging: null, production: null }
    const spy = vi.spyOn(apiSeki, 'get').mockResolvedValue({ data: mockP })

    const res = await fetchPipelinesByEnvironment('o/r')
    expect(res.data).toBe(mockP)
    expect(spy).toHaveBeenCalledWith('/products/o/r/pipelines/latest-by-environment')
  })
})
