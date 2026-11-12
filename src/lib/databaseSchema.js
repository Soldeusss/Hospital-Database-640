import savedSchema from '../data/schema.json'

export function getSavedDatabaseSchema() {
  return Array.isArray(savedSchema) ? savedSchema : []
}
