import { toast } from 'sonner'

/**
 * Controls that are not wired up yet explain when they arrive instead of
 * silently doing nothing. Remove usages as phases land.
 */
export function comingSoon(feature: string, phase: number): void {
  toast.info(`${feature} arrives in Phase ${phase}`, { id: `coming-soon-${feature}` })
}
