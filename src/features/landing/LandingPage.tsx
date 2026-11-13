import { FeaturesSection } from '@/features/landing/components/FeaturesSection'
import { FreeForeverSection } from '@/features/landing/components/FreeForeverSection'
import { HeroSection } from '@/features/landing/components/HeroSection'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function LandingPage() {
  useDocumentTitle()

  return (
    <>
      <HeroSection />
      <FeaturesSection />
      <FreeForeverSection />
    </>
  )
}
