import { useEffect, useState } from 'react'
import { fetchCheckrideCatalog, type CheckrideProduct } from '../lib/api/checkridePrep'
import { logDevError } from '../lib/api/errors'

// Products this account may open. Empty while nothing is released, and empty
// on failure: this only decides whether an optional entry point appears.
export function useCheckrideCatalog(): CheckrideProduct[] {
  const [products, setProducts] = useState<CheckrideProduct[]>([])
  useEffect(() => {
    let current = true
    fetchCheckrideCatalog()
      .then((list) => {
        if (current) setProducts(list.filter((p) => p.unlocked))
      })
      .catch((err) => logDevError('useCheckrideCatalog', err))
    return () => {
      current = false
    }
  }, [])
  return products
}
