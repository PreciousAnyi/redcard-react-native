export type Socket = { send: (data: string) => void; close: () => void };

/** Open connections, grouped by school. Messages carry no records, only the news that something changed. */
export class Live {
  #schools = new Map<string, Set<Socket>>();

  join(school: string, socket: Socket): void {
    this.leave(socket);
    this.#schools.set(school, (this.#schools.get(school) ?? new Set()).add(socket));
  }
  leave(socket: Socket): void {
    for (const [school, sockets] of this.#schools) if (sockets.delete(socket) && !sockets.size) this.#schools.delete(school);
  }
  changed(school: string): void {
    for (const socket of this.#schools.get(school) ?? []) {
      try {
        socket.send('{"type":"changed"}');
      } catch {
        this.leave(socket);
      }
    }
  }
}
