"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatWords = formatWords;
exports.resolveCount = resolveCount;
exports.numericQuantity = numericQuantity;
exports.bitQuantity = bitQuantity;
exports.bitWordQuantity = bitWordQuantity;
exports.templateName = templateName;
exports.buildOutputs = buildOutputs;
exports.buildMetrics = buildMetrics;
exports.initializeRegisterShares = initializeRegisterShares;
exports.renderRegisterMap = renderRegisterMap;
const vrack2_core_1 = require("vrack2-core");
/**
 * How many Holding registers one value occupies. 32 bit formats are word swapped on the
 * wire (low word first), which is what OWEN and most Chinese units do.
 */
function formatWords(format) {
    return format && format.indexOf('32') >= 0 ? 2 : 1;
}
function resolveCount(group, options) {
    if (group.kind === 'numeric' && group.items)
        return group.items.length;
    if (typeof group.count === 'number')
        return group.count;
    if (typeof group.count === 'string') {
        const value = Number(options ? options[group.count] : undefined);
        if (!Number.isFinite(value) || value <= 0)
            return group.defaultCount ?? 0;
        return value;
    }
    if (group.kind === 'numeric')
        return group.quantity ?? group.defaultCount ?? 0;
    return group.defaultCount ?? 0;
}
function numericQuantity(group, options) {
    if (group.items)
        return group.items.length;
    if (group.quantity)
        return group.quantity;
    return resolveCount(group, options);
}
function bitQuantity(group, options) {
    if (group.quantity)
        return group.quantity;
    return Math.ceil(resolveCount(group, options) / 8) * 8;
}
function bitWordQuantity(group, options) {
    if (group.quantity)
        return group.quantity;
    return Math.ceil(resolveCount(group, options) / 16);
}
function templateName(template, index) {
    if (!template)
        return undefined;
    if (template.includes('%d'))
        return template.replace('%d', String(index + 1));
    return `${template}${index + 1}`;
}
function buildOutputs(groups, options) {
    const result = {};
    for (const group of groups) {
        if (group.kind === 'bits' || group.kind === 'bitWords') {
            if (!group.outputTemplate)
                continue;
            const count = resolveCount(group, options);
            for (let i = 0; i < count; i++) {
                const name = templateName(group.outputTemplate, i);
                if (name)
                    result[name] = vrack2_core_1.Port.standard().description(`${group.title} ${name}`);
            }
            continue;
        }
        if (group.items) {
            for (let i = 0; i < group.items.length; i++) {
                const item = group.items[i];
                const name = item.output ?? templateName(group.outputTemplate, i);
                if (name)
                    result[name] = vrack2_core_1.Port.standard().description(`${item.title ?? item.name} ${name}`);
            }
            continue;
        }
        if (!group.outputTemplate)
            continue;
        const count = numericQuantity(group, options);
        for (let i = 0; i < count; i++) {
            const name = templateName(group.outputTemplate, i);
            if (name)
                result[name] = vrack2_core_1.Port.standard().description(`${group.title} ${name}`);
        }
    }
    return result;
}
function buildMetrics(groups, options) {
    const result = {};
    for (const group of groups) {
        if (group.kind === 'bits' || group.kind === 'bitWords') {
            if (!group.metricTemplate)
                continue;
            const count = resolveCount(group, options);
            for (let i = 0; i < count; i++) {
                const name = templateName(group.metricTemplate, i);
                if (name)
                    result[name] = vrack2_core_1.Metric.one().descriptions(`${group.title} ${name}`);
            }
            continue;
        }
        if (group.items) {
            for (let i = 0; i < group.items.length; i++) {
                const item = group.items[i];
                const name = item.metric ?? templateName(group.metricTemplate, i);
                if (name)
                    result[name] = vrack2_core_1.Metric.one().descriptions(`${item.title ?? item.name} ${item.unit ?? ''}`.trim());
            }
            continue;
        }
        if (!group.metricTemplate)
            continue;
        const count = numericQuantity(group, options);
        for (let i = 0; i < count; i++) {
            const name = templateName(group.metricTemplate, i);
            if (name)
                result[name] = vrack2_core_1.Metric.one().descriptions(`${group.title} ${name} ${group.unit ?? ''}`.trim());
        }
    }
    return result;
}
function initializeRegisterShares(ctx, groups) {
    if (!ctx.shares)
        ctx.shares = {};
    for (const group of groups) {
        if (group.kind === 'bits' || group.kind === 'bitWords') {
            if (!group.shareArray)
                continue;
            const count = resolveCount(group, ctx.options);
            if (!Array.isArray(ctx.shares[group.shareArray]) || ctx.shares[group.shareArray].length !== count) {
                ctx.shares[group.shareArray] = new Array(count).fill(0);
            }
            continue;
        }
        if (group.shareArray) {
            const count = numericQuantity(group, ctx.options);
            if (!Array.isArray(ctx.shares[group.shareArray]) || ctx.shares[group.shareArray].length !== count) {
                ctx.shares[group.shareArray] = new Array(count).fill(0);
            }
        }
        if (group.shareObject && !ctx.shares[group.shareObject]) {
            ctx.shares[group.shareObject] = {};
        }
    }
}
function renderRegisterMap(groups) {
    const rows = [
        '| name | func | address | count | parse | transform | invalid | unit | port | metric |',
        '|---|---|---:|---:|---|---|---|---|---|---|',
    ];
    for (const group of groups) {
        if (group.kind === 'bits' || group.kind === 'bitWords') {
            const count = resolveCount(group, {});
            rows.push([
                group.id,
                hex(group.func),
                hex(group.address),
                count,
                group.kind === 'bits' ? 'bits' : `bitWords:${group.wordOrder ?? 'be'}`,
                group.invertOption ? `invert:${group.invertOption}` : '',
                '',
                '',
                group.outputTemplate ?? '',
                group.metricTemplate ?? '',
            ].join(' | '));
            continue;
        }
        if (group.items) {
            group.items.forEach((item, index) => {
                rows.push([
                    item.name,
                    hex(group.func),
                    hex(group.address + index * 2),
                    1,
                    item.format ?? group.format ?? 'uint16be',
                    transformText(item, group),
                    invalidText(item.invalid ?? group.invalid),
                    item.unit ?? group.unit ?? '',
                    item.output ?? templateName(group.outputTemplate, index) ?? '',
                    item.metric ?? templateName(group.metricTemplate, index) ?? '',
                ].join(' | '));
            });
            continue;
        }
        rows.push([
            group.id,
            hex(group.func),
            hex(group.address),
            numericQuantity(group, {}),
            group.format ?? 'uint16be',
            transformText(undefined, group),
            invalidText(group.invalid),
            group.unit ?? '',
            group.outputTemplate ?? '',
            group.metricTemplate ?? '',
        ].join(' | '));
    }
    return '## Register map\n\n' + rows.join('\n');
}
function transformText(item, group) {
    const map = item?.map ?? group.map;
    const offset = item?.offset ?? group.offset;
    const scale = item?.scale ?? group.scale;
    const precision = item?.precision ?? group.precision;
    const parts = [];
    if (offset !== undefined)
        parts.push(`raw - ${offset}`);
    if (map)
        parts.push(`${map.from[0]}..${map.from[1]} -> ${map.to[0]}..${map.to[1]}`);
    if (scale !== undefined)
        parts.push(`* ${scale}`);
    if (precision !== undefined)
        parts.push(`round:${precision}`);
    return parts.join(', ');
}
function invalidText(values) {
    return values ? values.join(', ') : '';
}
function hex(value) {
    return `0x${value.toString(16).padStart(2, '0').toUpperCase()}`;
}
