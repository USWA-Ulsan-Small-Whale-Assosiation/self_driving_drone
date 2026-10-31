import type { LatLng } from '../../types'
import { ApiError, type SearchApi } from '../types'
import { SearchSimulator } from './simulator'

let shared: SearchSimulator | null = null

export function getSimulator() {
  shared ??= new SearchSimulator()
  return shared
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

// HttpApi와 같은 모양으로 시뮬레이터를 감싼다. 응답 지연·거부·네트워크 단절도 흉내 낸다.
export class MockApi implements SearchApi {
  private readonly sim: SearchSimulator

  constructor(sim: SearchSimulator) {
    this.sim = sim
  }

  private async call<T>(fn: () => T, status = 422): Promise<T> {
    await delay(60 + Math.random() * 90)
    if (this.sim.faults.serverDown) throw new ApiError(0, 'network')
    try {
      return structuredClone(fn())
    } catch (e) {
      if (e instanceof ApiError) throw e
      throw new ApiError(status, e instanceof Error ? e.message : String(e))
    }
  }

  getStatus() {
    return this.call(() => this.sim.getStatus())
  }

  listChat() {
    return this.call(() => this.sim.getChat())
  }

  async sendChat(text: string, image: File | null) {
    // 실제 백엔드는 사진을 저장하고 주소를 돌려준다. 여기서는 브라우저 메모리의 주소를 쓴다
    const imageUrl = image ? URL.createObjectURL(image) : null
    return this.call(() => this.sim.addChat(text, imageUrl))
  }

  clearChat() {
    return this.call(() => this.sim.clearChat(), 409)
  }

  startSearch(area: LatLng[]) {
    return this.call(() => this.sim.start(area), 409)
  }

  stopSearch() {
    return this.call(() => this.sim.stop(), 409)
  }

  listFindings(since?: number) {
    return this.call(() => this.sim.getFindings(since))
  }

  // 모의 모드에서는 MockCamera가 시뮬레이터를 그려 영상으로 만든다
  videoSource() {
    return { kind: 'mock' as const }
  }
}
