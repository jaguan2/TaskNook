import { memo, useEffect, useMemo, useState } from 'react';
import { COMMON_PLACES, commonPropModelOptions, resolveCommonProps } from '../lib/commonRooms';
import { catalogImages, catalogModelRequest } from '../services/catalogModels';
import { useI18n } from '../i18n/I18nProvider';
import CommonRoom from './CommonRoom';
import RoomLoadingScreen from './RoomLoadingScreen';

export const ROOM_PREVIEW_BUDGET_MS = 1200;

function progressFor(requests) {
  return { total: requests.length,
    complete: requests.filter(request => catalogImages.snapshot(request).status !== 'loading').length };
}

/** Give this place's unique images a short head start. After that, the room
 * opens with SVG for any pending models and swaps in each frame as it arrives. */
export default memo(function CommonRoomEntry({ onCancel, ...props }) {
  const scene = COMMON_PLACES[props.session.sceneId];
  const { label } = useI18n();
  const requests = useMemo(() => [...new Map(resolveCommonProps(scene)
    .map(p => catalogModelRequest(commonPropModelOptions(p)))
    .filter(Boolean).map(request => [request.id, request])).values()], [scene]);
  const [progress, setProgress] = useState(() => progressFor(requests));
  const [opened, setOpened] = useState(progress.complete === progress.total);

  useEffect(() => {
    let preparing = true;
    const enter = () => {
      preparing = false;
      setOpened(true);
    };
    const deadline = setTimeout(enter, ROOM_PREVIEW_BUDGET_MS);
    const update = () => {
      if (!preparing) return;
      const next = progressFor(requests);
      setProgress(previous => previous.complete === next.complete && previous.total === next.total ? previous : next);
      if (next.complete === next.total) {
        clearTimeout(deadline);
        enter();
      }
    };
    const releases = requests.map(request => catalogImages.subscribe(request, update));
    update();
    return () => {
      clearTimeout(deadline);
      releases.forEach(release => release());
    };
  }, [requests]);

  return opened ? <CommonRoom {...props} /> : <RoomLoadingScreen
    roomName={label('commonPlaces', scene.id, scene.label)} {...progress} onCancel={onCancel} />;
});
