interface AirtimeSession {
  phone?: string;
  phoneNumber?: string;
  amount?: number;
  network?: string;
}

const dataAirtimeSession = new Set<AirtimeSession>();

export const addDataAirtimeSession = (session: AirtimeSession) => {
  dataAirtimeSession.add(session);
};

export const removeDataAirtimeSession = (session: AirtimeSession) => {
  dataAirtimeSession.delete(session);
};

export const getDataAirtimeSessionsByPhoneNumber = (phoneNumber: string) => {
  return [...dataAirtimeSession].filter(
    (session) => session.phoneNumber === phoneNumber,
  );
};
