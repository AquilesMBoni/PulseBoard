package com.pulseboard.common;

import com.pulseboard.auth.AuthController.TooManyAttemptsException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
class ApiExceptionHandler {
  @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
  ProblemDetail conflict() {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "O item foi alterado por outra requisição. Recarregue.");
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  ProblemDetail validation(MethodArgumentNotValidException ex) {
    String msg = ex.getBindingResult().getFieldErrors().stream()
      .findFirst()
      .map(err -> err.getField() + ": " + err.getDefaultMessage())
      .orElse("Dados inválidos na requisição.");
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, msg);
  }

  /** Antes, a mensagem ("E-mail já cadastrado", "Credenciais inválidas"...) se perdia e a tela mostrava só o status. */
  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<ProblemDetail> status(ResponseStatusException ex) {
    ProblemDetail pd = ProblemDetail.forStatus(ex.getStatusCode());
    pd.setDetail(ex.getReason());
    return ResponseEntity.status(ex.getStatusCode()).headers(ex.getHeaders()).body(pd);
  }

  @ExceptionHandler(TooManyAttemptsException.class)
  ResponseEntity<ProblemDetail> tooMany(TooManyAttemptsException ex) {
    ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
    return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
      .header(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, ex.retryAfter().toSeconds())))
      .body(pd);
  }
}
