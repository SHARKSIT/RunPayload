#include <arpa/inet.h>
#include <errno.h>
#include <netinet/in.h>
#include <signal.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>

#ifndef RG_HOST_TEST
#define SIN_LEN(a) ((a).sin_len = sizeof(a))
#else
#define SIN_LEN(a) ((void)0)
#endif
#define LOADER_PORT 9021
#define CONNECT_TRIES 10
#define RETRY_MS 300
#define CHUNK_SIZE 65536

typedef struct { const uint8_t *start; const uint8_t *end; } payload_item;
extern const payload_item runpayload_items[];
extern const uint64_t runpayload_count;

static void sleep_ms(unsigned ms) {
    struct timespec ts = { (time_t)(ms / 1000), (long)(ms % 1000) * 1000000L };
    while (nanosleep(&ts, &ts) == -1 && errno == EINTR) {}
}
static int connect_loader(void) {
    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    SIN_LEN(addr);
    addr.sin_family = AF_INET;
    addr.sin_port = htons(LOADER_PORT);
    if (inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr) != 1) return -1;
    for (int i = 0; i < CONNECT_TRIES; ++i) {
        int fd = socket(AF_INET, SOCK_STREAM, 0);
        if (fd < 0) return -1;
        if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) == 0) return fd;
        close(fd);
        sleep_ms(RETRY_MS);
    }
    return -1;
}
static int send_all(int fd, const uint8_t *data, size_t size) {
    size_t sent = 0;
    while (sent < size) {
        size_t chunk = size - sent;
        if (chunk > CHUNK_SIZE) chunk = CHUNK_SIZE;
        ssize_t n = send(fd, data + sent, chunk, MSG_NOSIGNAL);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return -1;
        sent += (size_t)n;
    }
    return 0;
}
int main(void) {
    signal(SIGPIPE, SIG_IGN);
    setvbuf(stdout, NULL, _IONBF, 0);
    printf("[RunPayload] %llu payload(s) queued\n", (unsigned long long)runpayload_count);
    for (uint64_t i = 0; i < runpayload_count; ++i) {
        const payload_item *p = &runpayload_items[i];
        size_t size = (size_t)(p->end - p->start);
        printf("[RunPayload] sending %llu/%llu (%zu bytes)\n",
               (unsigned long long)(i + 1), (unsigned long long)runpayload_count, size);
        int fd = connect_loader();
        if (fd < 0 || send_all(fd, p->start, size) != 0) {
            if (fd >= 0) close(fd);
            printf("[RunPayload] failed at payload %llu\n", (unsigned long long)(i + 1));
            return 1;
        }
        shutdown(fd, SHUT_WR);
        close(fd);
        sleep_ms(250);
    }
    puts("[RunPayload] all payloads sent");
    return 0;
}
