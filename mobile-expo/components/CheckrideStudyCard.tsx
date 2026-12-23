import { router } from 'expo-router'
import { Card } from './Card'
import { SectionHeader } from './SectionHeader'
import { Button } from './Button'
import { useCheckrideCatalog } from '../hooks/useCheckrideCatalog'

// Renders nothing unless the server says this account can open a product.
// No locked or purchase state: none of these products is sold in the app.
export function CheckrideStudyCard() {
  const products = useCheckrideCatalog()
  if (!products.length) return null
  return (
    <Card accent="gold">
      <SectionHeader title="Checkride Prep" subtitle={products.some((p) => p.preview) ? 'Admin preview: includes unapproved material.' : 'Study by ACS area and task.'} />
      {products.map((p) => (
        <Button
          key={p.certificateKey}
          label={p.title}
          variant="secondary"
          onPress={() => router.push({ pathname: '/(app)/library/checkride/[certificate]', params: { certificate: p.certificateKey } })}
        />
      ))}
    </Card>
  )
}
