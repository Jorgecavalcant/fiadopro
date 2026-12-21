import { describe, it, expect } from 'vitest';
import { RegistrationDataSchema, validCnpj } from './registrationData.js';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

describe('cadastro CPF/CNPJ', () => {
  it('valida formato, dígitos e repetições', () => {
    expect(RegistrationDataSchema.safeParse({ personType: 'PF', cpf: '529.982.247-25' }).success).toBe(true);
    expect(RegistrationDataSchema.safeParse({ personType: 'PF', cpf: '' }).success).toBe(true);
    expect(RegistrationDataSchema.safeParse({ personType: 'PF', cpf: '111.111.111-11' }).success).toBe(false);
    expect(RegistrationDataSchema.safeParse({ personType: 'PF', cpf: '529x98224725' }).success).toBe(false);
    expect(validCnpj('12.ABC.345/01DE-35')).toBe(true);
    expect(validCnpj('12.ABC.345/01DE-36')).toBe(false);
    expect(validCnpj('11.111.111/1111-11')).toBe(false);
  });
  it('exige CPF válido do sócio e endereço completo para PJ', () => {
    const company = {
      personType: 'PJ', cnpj: '11.222.333/0001-81', razaoSocial: 'Empresa Exemplo',
      nomeFantasia: '', cnae: '', atividade: '',
      endereco: { cep: '01001000', rua: 'Rua Exemplo', numero: '1', complemento: 'Sala 1', bairro: 'Centro', cidade: 'São Paulo', uf: 'SP' },
      socio: { nome: 'Pessoa Exemplo', cpf: '529.982.247-25' },
    };
    expect(RegistrationDataSchema.safeParse(company).success).toBe(true);
    expect(RegistrationDataSchema.safeParse({ ...company, socio: { ...company.socio, cpf: '529.982.247-26' } }).success).toBe(false);
    expect(RegistrationDataSchema.safeParse({ ...company, socio: { ...company.socio, nome: '' } }).success).toBe(false);
    for (const key of Object.keys(company.endereco)) {
      expect(RegistrationDataSchema.safeParse({ ...company, endereco: { ...company.endereco, [key]: '' } }).success, key).toBe(false);
    }
    expect(RegistrationDataSchema.safeParse({ ...company, cnpj: '11.222.333/0001-82' }).success).toBe(false);
  });
  it('migration e rollback preservam dados legados em banco isolado', async () => {
    const db = new PGlite();
    try {
      await db.exec("CREATE TABLE users (id int primary key); CREATE TABLE customers (id int primary key); INSERT INTO users VALUES (1); INSERT INTO customers VALUES (1);");
      await db.exec(await readFile('migrations/027_registration_data.sql', 'utf8'));
      await db.exec("UPDATE customers SET registration_data = '{\"personType\":\"PF\"}'::jsonb WHERE id = 1");
      expect((await db.query('SELECT registration_data FROM customers')).rows[0]).toEqual({ registration_data: { personType: 'PF' } });
      await db.exec(await readFile('migrations/down/027_registration_data.sql', 'utf8'));
      expect((await db.query('SELECT id FROM customers')).rows).toEqual([{ id: 1 }]);
    } finally { await db.close(); }
  });
});
