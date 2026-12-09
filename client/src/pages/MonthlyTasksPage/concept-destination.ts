export function conceptDestination(taskId: string, cardIds: string[] = []) {
  return cardIds.length === 1
    ? '/concepts/' + encodeURIComponent(cardIds[0])
    : '/concepts?taskId=' + encodeURIComponent(taskId);
}
