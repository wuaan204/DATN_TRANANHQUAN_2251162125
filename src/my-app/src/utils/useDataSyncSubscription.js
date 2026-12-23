import { useEffect, useRef } from "react";

// Đăng ký nhận thông báo sau mỗi chu kỳ đồng bộ poll/focus thành công.
// Luôn gọi handler mới nhất mà không cần đăng ký lại mỗi lần render.
export function useDataSyncSubscription(subscribe, handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!subscribe) return undefined;
    return subscribe((reason) => {
      handlerRef.current(reason);
    });
  }, [subscribe]);
}
