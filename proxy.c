#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef _WIN32

#include <winsock2.h>
#include <ws2tcpip.h>

#pragma comment(lib, "ws2_32.lib")

typedef SOCKET socket_t;

#define CLOSE_SOCKET closesocket

#else

#include <unistd.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>

typedef int socket_t;

#define CLOSE_SOCKET close

#endif

#define PROXY_PORT 8084
#define SPRING_PORT 8085

#define BUFFER_SIZE 8192

void send_all(socket_t client, const char *data, size_t length)
{
    while (length > 0) {

        int n = send(client, data, (int)length, 0);

        if (n <= 0)
            return;

        data += n;
        length -= n;
    }
}

const char *content_type(const char *path)
{
    const char *ext = strrchr(path, '.');

    if (!ext)
        return "application/octet-stream";

    if (strcmp(ext, ".html") == 0)
        return "text/html; charset=utf-8";

    if (strcmp(ext, ".css") == 0)
        return "text/css; charset=utf-8";

    if (strcmp(ext, ".js") == 0)
        return "application/javascript";

    if (strcmp(ext, ".json") == 0)
        return "application/json";

    if (strcmp(ext, ".png") == 0)
        return "image/png";

    if (strcmp(ext, ".jpg") == 0)
        return "image/jpeg";

    return "application/octet-stream";
}

void error_page(socket_t client, int status)
{
    char filename[64];

    snprintf(filename, sizeof(filename),
             "public/%d.html", status);

    FILE *file = fopen(filename, "rb");

    if (!file) {

        const char *fallback =
            "<h1>HTTP Error</h1>";

        char response[512];

        int n = snprintf(
            response,
            sizeof(response),
            "HTTP/1.1 %d Error\r\n"
            "Content-Type: text/html\r\n"
            "Content-Length: %zu\r\n"
            "Connection: close\r\n\r\n%s",
            status,
            strlen(fallback),
            fallback
        );

        send_all(client, response, n);
        return;
    }

    fseek(file, 0, SEEK_END);

    long size = ftell(file);

    rewind(file);

    if (size < 0 || size > 1024 * 1024) {
        fclose(file);
        return;
    }

    char *body = malloc((size_t)size);

    if (!body) {
        fclose(file);
        return;
    }

    size_t read_size = fread(body, 1, size, file);

    fclose(file);

    char header[512];

    int header_size = snprintf(
        header,
        sizeof(header),
        "HTTP/1.1 %d Error\r\n"
        "Content-Type: text/html; charset=utf-8\r\n"
        "Content-Length: %zu\r\n"
        "Connection: close\r\n\r\n",
        status,
        read_size
    );

    send_all(client, header, header_size);
    send_all(client, body, read_size);

    free(body);
}

void serve_static(socket_t client, const char *path)
{
    char filename[1024];

    snprintf(filename, sizeof(filename),
             "public%s", path);

    FILE *file = fopen(filename, "rb");

    if (!file) {
        error_page(client, 404);
        return;
    }

    fseek(file, 0, SEEK_END);

    long size = ftell(file);

    rewind(file);

    if (size < 0 || size > 5 * 1024 * 1024) {
        fclose(file);
        error_page(client, 403);
        return;
    }

    char *body = malloc((size_t)size + 1);

    if (!body) {
        fclose(file);
        error_page(client, 500);
        return;
    }

    size_t read_size = fread(body, 1, size, file);

    fclose(file);

    char header[512];

    int n = snprintf(
        header,
        sizeof(header),
        "HTTP/1.1 200 OK\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %zu\r\n"
        "Connection: close\r\n\r\n",
        content_type(path),
        read_size
    );

    send_all(client, header, n);
    send_all(client, body, read_size);

    free(body);
}

void redirect_home(socket_t client)
{
    const char *response =
        "HTTP/1.1 302 Found\r\n"
        "Location: http://localhost:8085/\r\n"
        "Content-Length: 0\r\n"
        "Connection: close\r\n\r\n";

    send_all(client, response, strlen(response));
}

void handle_client(socket_t client)
{
    char request[BUFFER_SIZE] = {0};

    int n = recv(client, request, sizeof(request) - 1, 0);

    if (n <= 0)
        return;

    char method[16];
    char path[2048];

    if (sscanf(request, "%15s %2047s", method, path) != 2) {
        error_page(client, 400);
        return;
    }

    if (strcmp(method, "GET") != 0 &&
        strcmp(method, "HEAD") != 0) {

        error_page(client, 405);
        return;
    }

    // Remove query string.
    char *query = strchr(path, '?');

    if (query)
        *query = '\0';

    if (strcmp(path, "/") == 0) {
        redirect_home(client);
        return;
    }

    // Static assets.
    if (strncmp(path, "/css/", 5) == 0 ||
        strncmp(path, "/js/", 4) == 0 ||
        strcmp(path, "/404.html") == 0 ||
        strcmp(path, "/403.html") == 0 ||
        strcmp(path, "/405.html") == 0) {

        serve_static(client, path);
        return;
    }

    if (strcmp(path, "/blocked") == 0) {
        error_page(client, 403);
        return;
    }

    if (strcmp(path, "/missing") == 0) {
        error_page(client, 404);
        return;
    }

    /*
       Other requests:
       Forward to Spring Boot.
       Implement a complete HTTP reverse proxy
       for production use.
    */

    error_page(client, 404);
}

int main(void)
{
#ifdef _WIN32

    WSADATA wsa;

    WSAStartup(MAKEWORD(2, 2), &wsa);

#endif

    socket_t server = socket(
        AF_INET,
        SOCK_STREAM,
        0
    );

    struct sockaddr_in address = {0};

    address.sin_family = AF_INET;
    address.sin_port = htons(PROXY_PORT);
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);

    if (bind(server,
        (struct sockaddr *)&address,
        sizeof(address)) < 0) {

        perror("bind");
        CLOSE_SOCKET(server);
        return 1;
    }

    if (listen(server, 100) < 0) {
        perror("listen");
        CLOSE_SOCKET(server);
        return 1;
    }

    printf("C HTTP server running on %d\n", PROXY_PORT);

    while (1) {

        socket_t client = accept(server, NULL, NULL);

        if (client < 0)
            continue;

        handle_client(client);

        CLOSE_SOCKET(client);
    }

    CLOSE_SOCKET(server);

#ifdef _WIN32
    WSACleanup();
#endif

    return 0;
}