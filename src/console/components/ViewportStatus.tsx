import { Map, Radio, Video } from 'lucide-react'
import type { LinkState } from '../hooks/useSearchData'
import type { VideoStats, ViewId } from '../lib/contract'

export function ViewportStatus({ main, demo, video, online, link }: { main: ViewId; demo: boolean; video: VideoStats; online: boolean; link: LinkState }) {
  const live = video.state === 'live'
  let connectionText = '기체 연결 대기'
  if (link !== 'ok') {
    connectionText = '서버 연결 확인'
  } else if (online) {
    connectionText = '기체 연결됨'
  }

  let videoText = '영상 연결 대기'
  if (live) {
    videoText = demo ? '예시 영상 재생' : '영상 수신 중'
  } else if (video.state === 'off') {
    videoText = '영상 꺼짐'
  }

  return <div className="viewport-status" aria-label="현재 보기 상태">
    <span className="viewport-title">{main === 'video' ? <Video size={13} /> : <Map size={13} />}{main === 'video' ? '기체 01 · 카메라' : '수색 지도'}</span>
    {!demo && <span className="viewport-source">{main === 'video' ? 'MJPEG' : '실시간 위치'}</span>}
    {main === 'video' && video.width && video.height && <span className="viewport-resolution num">{video.width} × {video.height}</span>}
    {!demo && <span className="viewport-link" data-connected={online && link === 'ok'}><Radio size={12} />{connectionText}</span>}
    {main === 'video' && <span className="viewport-video" data-live={live}>{videoText}</span>}
  </div>
}
