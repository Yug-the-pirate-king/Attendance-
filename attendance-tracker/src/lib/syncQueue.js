import { get, set, createStore } from 'idb-keyval'

const customStore = createStore('roll-db', 'sync-queue')

const QUEUE_KEY = 'pending_writes'

export async function getQueue() {
  try {
    return (await get(QUEUE_KEY, customStore)) || []
  } catch (err) {
    console.error('failed to read sync queue', err)
    return []
  }
}

export async function setQueue(queue) {
  try {
    await set(QUEUE_KEY, queue, customStore)
  } catch (err) {
    console.error('failed to write sync queue', err)
  }
}

export async function enqueueSyncOperation(operation) {
  const queue = await getQueue()
  queue.push({
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    ...operation,
    attempts: 0,
    createdAt: new Date().toISOString(),
  })
  await setQueue(queue)
}

export async function removeSyncOperation(id) {
  const queue = (await getQueue()).filter((item) => item.id !== id)
  await setQueue(queue)
}

export async function processSyncQueue(executor) {
  let queue = await getQueue()
  if (queue.length === 0) return { processed: 0, failed: 0 }

  let processed = 0
  let failed = 0
  const remaining = []

  for (const item of queue) {
    try {
      await executor(item)
      processed += 1
    } catch (err) {
      console.warn('sync queue item failed', item, err)
      const attempts = (item.attempts || 0) + 1
      if (attempts < 5) {
        remaining.push({ ...item, attempts, retryAfter: new Date(Date.now() + attempts * 30000).toISOString() })
      } else {
        failed += 1
      }
    }
  }

  await setQueue(remaining)
  return { processed, failed, remaining: remaining.length }
}

export async function clearSyncQueue() {
  await setQueue([])
}
