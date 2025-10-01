function hexToRGBA(hex) {
    if (!hex) {
        console.warn("No hex colour supplied to hexToRGBA");
        return { r: 0, g: 0, b: 0, a: 0.0 };
    }

    hex = hex.replace(/^\#/, ''); // remove # at start
    if (!hex.match(/^(?:(?:[\dA-F]{3}){1,2}|(?:[\dA-F]{4}){1,2})$/i)) {
        console.warn("Invalid hex colour supplied to hexToRGBA");
        return { r: 0, g: 0, b: 0, a: 0.0 };
    }

    if (hex.length == 6) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);

        return { r, g, b, a: 1.0 };
    } else if (hex.length == 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a = parseInt(hex.slice(6, 8), 16) / 255.0;

        return { r, g, b, a };
    } else if (hex.length == 3) {
        const r = parseInt(hex.slice(0, 1), 16);
        const g = parseInt(hex.slice(1, 2), 16);
        const b = parseInt(hex.slice(2, 3), 16);

        return { r, g, b, a: 1.0 };
    } else if (hex.length == 4) {
        const r = parseInt(hex.slice(0, 1), 16);
        const g = parseInt(hex.slice(1, 2), 16);
        const b = parseInt(hex.slice(2, 3), 16);
        const a = parseInt(hex.slice(3, 4), 16) / 255.0;

        return { r, g, b, a };
    }

    return { r: 0, g: 0, b: 0, a: 0.0 };
}

export {
    hexToRGBA,
}