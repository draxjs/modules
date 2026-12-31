function getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((ref, key) => ref?.[key], obj)
}

export default getNestedValue;

export {getNestedValue}
