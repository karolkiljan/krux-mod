export function createQueue({ concurrency = 1 } = {}) {
  const queued = []
  const busyKeys = new Set()
  let running = 0
  let idleWaiters = []

  function next() {
    while (running < concurrency) {
      const at = 0
      if (queued.length === 0 || busyKeys.has(queued[at].key)) break
      const [job] = queued.splice(at, 1)
      start(job)
    }
    if (queued.length === 0) {
      const waiters = idleWaiters
      idleWaiters = []
      for (const resolve of waiters) resolve()
    }
  }

  async function start({ key, task, resolve, reject }) {
    running++
    busyKeys.add(key)
    try {
      resolve(await task())
    } catch (error) {
      reject(error)
    } finally {
      running--
      busyKeys.delete(key)
      next()
    }
  }

  return {
    run(key, task) {
      return new Promise((resolve, reject) => {
        queued.push({ key, task, resolve, reject })
        next()
      })
    },
    idle() {
      if (running === 0 && queued.length === 0) return Promise.resolve()
      return new Promise(resolve => idleWaiters.push(resolve))
    },
  }
}
