/** Tiny typed emitter bridging Phaser → React (game never imports React and vice versa). */
export interface GameBusEvents {
  'interact:member': { memberId: string };
  'interact:board': { unitId: string };
}

type Handler<T> = (payload: T) => void;

class GameBus {
  private handlers = new Map<keyof GameBusEvents, Set<Handler<never>>>();

  on<K extends keyof GameBusEvents>(event: K, h: Handler<GameBusEvents[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) this.handlers.set(event, (set = new Set()));
    set.add(h as Handler<never>);
    return () => set.delete(h as Handler<never>);
  }

  emit<K extends keyof GameBusEvents>(event: K, payload: GameBusEvents[K]): void {
    this.handlers.get(event)?.forEach((h) => (h as Handler<GameBusEvents[K]>)(payload));
  }
}

export const gameBus = new GameBus();
