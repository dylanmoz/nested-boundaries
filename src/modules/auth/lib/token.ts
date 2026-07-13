interface ParsedToken {
  subject: string;
  region: string;
}

export function parseToken(token: string): ParsedToken | null {
  const [subject, region] = token.split(":");
  if (!subject || !region) {
    return null;
  }
  return { subject, region };
}
