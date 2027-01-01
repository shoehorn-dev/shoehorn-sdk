// A question without parameters still has params. One that isn't given isn't there.
function scenario(read) {
  return { read: read, project: typeof read.params.project };
}
