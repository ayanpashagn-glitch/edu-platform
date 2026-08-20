-- Allow teachers to permanently delete student data
CREATE POLICY "Teachers delete profiles"
ON public.profiles
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers delete quiz_attempts"
ON public.quiz_attempts
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers delete doubts"
ON public.doubts
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'teacher'::app_role));

CREATE POLICY "Teachers delete user_roles"
ON public.user_roles
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'teacher'::app_role));