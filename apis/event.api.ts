import Event, { EventInput } from "@/models/Event";
import { del, get, patch, post } from "@/utils/fetcher";
import { getNextEndpoint } from "@/utils/nextApi";

export type { EventInput };

export const apiGetEvents = async (args: {
  startDate: number;
  endDate: number;
  signal?: AbortSignal;
}): Promise<Event[]> => {
  const { signal, ...params } = args;
  const { data, error } = await get({
    endpoint: getNextEndpoint("/api/events"),
    params,
    withCredentials: true,
    signal
  });
  return error ? [] : data;
}

export const apiCreateEvent = async (input: EventInput): Promise<Event> => {
  const { data } = await post({
    endpoint: getNextEndpoint("/api/events"),
    body: input,
    withCredentials: true
  });
  return data;
}

export const apiUpdateEvent = async (id: number, input: EventInput): Promise<Event> => {
  const { data } = await patch({
    endpoint: getNextEndpoint(`/api/events/${id}`),
    body: input,
    withCredentials: true
  });
  return data;
}

export const apiDeleteEvent = async (id: number): Promise<{ id: number }> => {
  const { data } = await del({
    endpoint: getNextEndpoint(`/api/events/${id}`),
    withCredentials: true
  });
  return data;
}
