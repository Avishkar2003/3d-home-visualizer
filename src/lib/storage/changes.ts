/**
 * Change notifications for stored projects, so every open view stays current:
 * in this tab via a listener set, and in other tabs via BroadcastChannel.
 */

const CHANNEL_NAME = 'spaceplanner:projects'

type Listener = () => void

const listeners = new Set<Listener>()
let channel: BroadcastChannel | null = null

function hasBroadcastChannel(): boolean {
  return typeof BroadcastChannel !== 'undefined'
}

function notifyLocal(): void {
  for (const listener of listeners) listener()
}

/** Call after every successful write. */
export function notifyProjectsChanged(): void {
  notifyLocal()
  if (!hasBroadcastChannel()) return
  // A channel never receives its own messages, so reuse ours when we have one
  // (avoids a duplicate local notification); otherwise post via a throwaway.
  if (channel) {
    channel.postMessage('changed')
  } else {
    const sender = new BroadcastChannel(CHANNEL_NAME)
    sender.postMessage('changed')
    sender.close()
  }
}

/** Subscribes to project changes from this and other tabs. Returns an unsubscribe function. */
export function onProjectsChanged(listener: Listener): () => void {
  listeners.add(listener)
  if (!channel && hasBroadcastChannel()) {
    channel = new BroadcastChannel(CHANNEL_NAME)
    channel.onmessage = notifyLocal
  }

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && channel) {
      channel.close()
      channel = null
    }
  }
}
