import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { listNotifications, popupForNew } from "@/lib/notifications";

/** Polls the spotter's alerts and fires phone pop-ups for anything new. */
export function useNotifications() {
  const query = useQuery({
    queryKey: ["notifications"],
    queryFn: listNotifications,
    refetchInterval: 25_000,
    staleTime: 10_000,
  });

  useEffect(() => {
    if (query.data) popupForNew(query.data);
  }, [query.data]);

  const items = query.data ?? [];
  return {
    ...query,
    items,
    unread: items.filter((n) => !n.readAt).length,
  };
}
