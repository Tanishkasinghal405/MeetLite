import { useEffect, useState } from 'react';
import { LocalMedia } from '../services/webrtc/LocalMedia.js';

/** Opens the camera and microphone on mount and always releases them on unmount. */
export function useLocalMedia() {
  const [media, setMedia] = useState(null);
  const [state, setState] = useState(null);

  useEffect(() => {
    const instance = new LocalMedia();
    setMedia(instance);
    setState(instance.state);
    instance.subscribe(setState);
    instance.start();
    return () => instance.dispose();
  }, []);

  return { media, state };
}
