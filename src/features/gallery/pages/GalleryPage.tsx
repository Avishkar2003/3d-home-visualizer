import { Images } from 'lucide-react'
import { Link } from 'react-router'
import { paths } from '@/app/paths'
import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function GalleryPage() {
  useDocumentTitle('Gallery')

  return (
    <PhasePlaceholder
      icon={Images}
      phase={4}
      title="Community gallery"
      description="Browse, search and like designs published by the community, and filter them by room type."
      className="py-24"
    >
      <Button asChild>
        <Link to={paths.dashboard}>Start designing free</Link>
      </Button>
    </PhasePlaceholder>
  )
}
