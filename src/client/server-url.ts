/** Where the game server is. The build may set another host than the one of the page. */
export const SERVER_URL: string = import.meta.env.ONLINE_SERVER_URL || location.origin;
