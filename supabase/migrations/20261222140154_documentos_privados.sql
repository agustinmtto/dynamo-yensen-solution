insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('mandatos','mandatos',false,700000,array['application/pdf']);

-- Solo registrar objetos ya subidos por el actor al mandato indicado.
create function privado.pdf_valido(ruta text,mandato uuid,tamano bigint) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from storage.objects o where o.bucket_id='mandatos' and o.name=ruta
  and split_part(o.name,'/',1)=mandato::text and o.owner_id=auth.uid()::text
  and (o.metadata->>'size')::bigint=tamano and o.metadata->>'mimetype'='application/pdf')
$$;
revoke all on function privado.pdf_valido from public,anon,authenticated;
grant execute on function privado.pdf_valido to yensen_runtime;

create function privado.acceso_pdf(archivo text,subir boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select privado.capacidades() @> array['stock.ver','mandatos.ver_documentos'] and exists(
  select from negocio.mandatos m join negocio.ingresos_stock i on i.id=m.ingreso_id
  join negocio.vehiculos v on v.id=i.vehiculo_id
  where v.deleted_at is null and m.id::text=split_part(archivo,'/',1)
  and case when subir then 'mandatos.gestionar'=any(privado.capacidades())
    and archivo ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$'
   else exists(select from negocio.documentos_mandato d
    where d.mandato_id=m.id and d.ruta=archivo and d.deleted_at is null) end)
$$;
grant create on schema privado to yensen_runtime;
alter function privado.acceso_pdf owner to yensen_runtime;
revoke create on schema privado from yensen_runtime;
revoke all on function privado.acceso_pdf from public,anon;
grant execute on function privado.acceso_pdf to authenticated;
create policy subir_mandato on storage.objects for insert to authenticated
 with check(bucket_id='mandatos' and privado.acceso_pdf(name,true));
create policy leer_mandato on storage.objects for select to authenticated
 using(bucket_id='mandatos' and privado.acceso_pdf(name,false));
