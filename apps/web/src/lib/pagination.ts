export function pageItems(pageIndex: number, pageCount: number): (number | 'ellipsis')[] {
    const pages = new Set<number>();
    pages.add(0);
    pages.add(pageCount - 1);
    for (let i = Math.max(0, pageIndex - 1); i <= Math.min(pageCount - 1, pageIndex + 1); i++) {
        pages.add(i);
    }
    const sorted = [...pages].sort((a, b) => a - b);
    const items: (number | 'ellipsis')[] = [];
    let previous = -2;
    for (const page of sorted) {
        if (page - previous > 1) items.push('ellipsis');
        items.push(page);
        previous = page;
    }
    return items;
}
