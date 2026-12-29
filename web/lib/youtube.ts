// YouTube's own player, fetched only when a reader asks for a video. Reference: https://developers.google.com/youtube/iframe_api_reference

export type Player = { pauseVideo: () => void; destroy: () => void };
type Options = {
  /** the video to play; left out when playerVars name a list */
  videoId?: string; width: string; height: string; playerVars: Record<string, string | number>;
  events: { onReady: (e: { target: Player }) => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void };
};
export type YouTube = { Player: new (place: HTMLElement, options: Options) => Player };
declare global { interface Window { YT?: YouTube; onYouTubeIframeAPIReady?: () => void } }

const API = "https://www.youtube.com/iframe_api";
let asked: Promise<YouTube> | null = null;

/** @return [Promise<YouTube>] YouTube's player code, fetched once for the page; rejects when it cannot be, and the next call tries again */
export function loadYouTube(): Promise<YouTube> {
  asked ??= new Promise<YouTube>((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = API;
    script.onerror = () => { asked = null; script.remove(); reject(new Error("YouTube's player did not load")); };
    document.head.append(script);
  });
  return asked;
}
