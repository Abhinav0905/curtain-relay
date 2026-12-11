export const versionQuery = `
  CALL dbms.components() YIELD name, versions
  WHERE name = 'Relate'
  RETURN versions[0] AS version
`;

export const countsQuery = `
  MATCH (node)
  OPTIONAL MATCH (node)-[relationship]->()
  RETURN count(DISTINCT node) AS nodes, count(relationship) AS relationships
`;
